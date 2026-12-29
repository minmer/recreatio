/**
 * 2026-12-26 — TWO VERSIONS, ONE QUESTION, „PORÓWNANIE” (documentation/CANTORIUM.md "Control room"): the same phrase in two versions with about
 * a bar around it, called only 1 and 2 in random order, equally loud, switching at the same place in the music. First 1 is heard,
 * then 2; the space bar repeats both. Answers 1, 2, 0 (no difference), N (neither); what they were is said after the answer, under the next card. With several
 * takes the winner meets the next one straight away. After `REGIE.sitting` questions a pause is offered, and "decide the rest
 * yourself" is always there.
 * 2026-12-29 — "Next" asks another question first; this one comes again behind the others. Until the two are ready the button says why.
 * 2026-12-27 — What is heard is the word the two differ in most, with its neighbours (`LineCard.tsx`); the singer may make it wider.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from '../../../core/i18n';
import { REGIE } from '../../dsp/regie/constants';
import { flipped, type Question } from '../../dsp/regie/questions';
import { Answer, Card, PlayButton, Steps, useKeys, WaitNote } from './Card';
import { Finished } from './Finished';
import { LineButton, LineText, Widths, WordHead } from './LineCard';
import { reachWords, versionWords } from './regieWords';
import type { ScreenProps } from './RegieMode';
import type { Pair } from './room';
import type { Waits } from './roomSound';

export function QuestionCards(p: ScreenProps) {
  const { view, room, canWrite, go, fail } = p;
  const t = useT();
  const [asked, setAsked] = useState(0);
  /* What the last two were, said quietly under the next card. */
  const [told, setTold] = useState('');
  const lastPlace = useRef<number | null>(null);
  /* Put off: they come again when the others are answered (or put off as well). */
  const [later, setLater] = useState<readonly string[]>([]);
  /* All were put off: they are asked once more, from this one on. */
  const [anew, setAnew] = useState<string | null>(null);
  const waiting = view.questions.filter((x) => !later.includes(x.id)), off = view.questions.length - waiting.length, list = waiting.length > 0 ? waiting : view.questions;
  /* The place just answered first: the winner meets the next take while the ear still has it. */
  const q = list.find((x) => x.id === anew) ?? list.find((x) => x.index === lastPlace.current) ?? list[0];
  if (q !== undefined) lastPlace.current = q.index;
  const next = list.find((x) => x.id !== q?.id) ?? view.questions.find((x) => x.id !== q?.id);
  const putOff = next === undefined || q === undefined ? null : () => { lastPlace.current = null; setLater((l) => (waiting.length > 1 ? [...l, q.id] : [])); setAnew(waiting.length > 1 ? null : view.questions.find((x) => x.id !== q.id)?.id ?? null); };
  useEffect(() => { if (next !== undefined) room.versions(next, p.sound.width).catch(() => undefined); }, [next, room, p.sound.width]);

  if (q === undefined) return <Finished {...p} words={t('cantoriumRegie.questions.done')} />;
  if (asked >= REGIE.sitting) {
    return (
      <section className="wk-box ct-rg-card" data-ct="rg-pause">
        <h2 className="ct-rg-words">{t('cantoriumRegie.questions.pause')}</h2>
        <p>{t('cantoriumRegie.questions.pauseNote', { count: view.questions.length })}</p>
        <div className="ct-rg-answers">
          <Answer id="later" strong label={t('cantoriumRegie.questions.later')} onClick={() => go('home')} />
          <Answer id="more" label={t('cantoriumRegie.questions.more')} onClick={() => setAsked(0)} />
          <Answer id="decide" label={t('cantoriumRegie.questions.decide')} onClick={() => { room.decideRest().then(() => go('home'), fail); }} />
        </div>
      </section>
    );
  }
  const total = Math.min(REGIE.sitting, asked + view.questions.length);
  return (
    <>
      <Compare key={q.id} {...p} q={q} count={t('cantoriumRegie.card.count', { n: Math.min(total, asked + 1 + (waiting.length > 0 ? off : 0)), of: total })} onLater={putOff} why={t(`cantoriumRegie.questions.why.${q.kind}`)} onDone={(said) => { setAsked((n) => n + 1); setTold(said); }} />
      <p className="ct-rg-told" aria-live="polite" data-ct="rg-told">{told === '' ? '' : t('cantoriumRegie.questions.before', { said: told })}</p>
      {canWrite && <button type="button" className="wk-link-btn ct-rg-rest" onClick={() => { room.decideRest().then(() => go('home'), fail); }} data-ct="rg-decide">{t('cantoriumRegie.questions.decide')}</button>}
    </>
  );
}

/** One question; `onDone`: the answer is written, and what the two were. */
function Compare({ room, sound, view, canWrite, edit, fail, go, q, count, why, onLater, onDone }: ScreenProps & { q: Question; count: string; why: string; onLater: (() => void) | null; onDone: (told: string) => void }) {
  const t = useT();
  const started = useRef(performance.now());
  /* b is called 1 when flipped; decided once per question. */
  const [flip] = useState(() => flipped());
  const [pair, setPair] = useState<Pair | null>(null);
  const [none, setNone] = useState(false);
  const [way, setWay] = useState<Waits | null>('take');
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  const id = `question:${q.id}`;
  /* The view this question was made from: an answer changes the view while the card still stands. */
  const place = view.places[q.index];
  const [focus] = useState(() => room.wordOfQuestion(q));
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    setWay('take');
    setFailed(false);
    room.versions(q, sound.width, (w) => { if (alive) setWay(w); }).then((x) => { if (!alive) return; setWay(null); if (x === null) setNone(true); else setPair(x); }, () => { if (alive) { setWay(null); setFailed(true); } });
    return () => { alive = false; };
  }, [room, q.id, sound.width, tries]); // eslint-disable-line react-hooks/exhaustive-deps

  const both = useCallback(() => {
    if (pair === null) return;
    const [one, two] = flip ? [pair.b, pair.a] : [pair.a, pair.b];
    /* 1, then 2; then it is quiet until a switch or the space bar. */
    sound.playPair(id, one, two, pair, 0, false, () => { sound.playPair(id, one, two, pair, 1, false).catch(fail); }).catch(fail);
  }, [pair, flip, sound, id, fail]);
  useEffect(() => { both(); return () => sound.stop(); }, [both, sound]);

  const hear = (side: 0 | 1) => {
    if (pair === null) return;
    if (sound.what === id) { sound.hear(side); return; }
    const [one, two] = flip ? [pair.b, pair.a] : [pair.a, pair.b];
    sound.playPair(id, one, two, pair, side, false).catch(fail);
  };
  const answer = (said: 'one' | 'two' | 'same' | 'neither') => {
    if (pair === null || busy || !canWrite) return;
    const choice = said === 'one' ? (flip ? 'b' : 'a') : said === 'two' ? (flip ? 'a' : 'b') : said;
    setBusy(true);
    sound.stop();
    const [one, two] = flip ? [q.b, q.a] : [q.a, q.b];
    const told = t('cantoriumRegie.questions.were', { one: versionWords(t, view, q.kind, one, two), two: versionWords(t, view, q.kind, two, one) });
    room.answer(q, pair, choice, sound.company, (performance.now() - started.current) / 1000).then(() => onDone(told), fail).finally(() => setBusy(false));
  };
  const on = sound.what === id;
  const waits = pair === null ? way : on ? sound.waits : null, broken = pair === null && failed;
  const again = () => { sound.wake(); if (broken) setTries((n) => n + 1); else if (!(on && sound.waits !== null)) both(); };
  const toggle = () => { if (on && sound.waits === null) sound.stop(); else again(); };
  useKeys({ ' ': again, ...(onLater === null ? {} : { pagedown: onLater }), 1: () => answer('one'), 2: () => answer('two'), 0: () => answer('same'), n: () => answer('neither'), arrowleft: () => hear(0), arrowright: () => hear(1), escape: () => go('home') });

  if (none) {
    /* The two cannot be put side by side cleanly: what plays stays. */
    return <section className="wk-box ct-rg-card" data-ct="rg-card"><p>{t('cantoriumRegie.questions.cannot')}</p><Answer id="skip" strong label={t('cantoriumRegie.questions.skip')} onClick={() => { room.skip(q.id).then(() => onDone(''), fail); }} /></section>;
  }
  return (
    <Card
      id={id} where={<LineButton room={room} index={q.index} at={view.words[focus]?.from ?? q.from} open={open} onOpen={() => setOpen((x) => !x)} />} words={<WordHead view={view} focus={focus} />} count={<Steps count={count} onNext={onLater} />}
      text={open ? <LineText room={room} view={view} index={q.index} focus={focus} canWrite={canWrite} fail={fail} /> : null}
      why={<><WaitNote waits={waits} more={onLater !== null} /><p>{why}{pair !== null && pair.choice.reach !== null && <> {reachWords(t, room, pair.choice.reach)}</>}</p></>}
      details={edit === null || place === undefined ? null : () => edit(q.from)}
      play={(
        <>
          <PlayButton on={on} label={t('cantoriumRegie.questions.repeat')} onClick={toggle} keyName={t('cantoriumRegie.key.space')} waits={waits} failed={broken} />
          <Widths sound={sound} />
          <span className="ct-rg-sides" role="group" aria-label={t('cantoriumRegie.questions.listenTo')}>
            <button type="button" className="ct-rg-side" disabled={pair === null} aria-pressed={on && sound.side === 0} onClick={() => hear(0)} data-ct="rg-hear-1">{t('cantoriumRegie.questions.hear', { n: 1 })} <kbd className="ct-rg-key">←</kbd></button>
            <button type="button" className="ct-rg-side" disabled={pair === null} aria-pressed={on && sound.side === 1} onClick={() => hear(1)} data-ct="rg-hear-2">{t('cantoriumRegie.questions.hear', { n: 2 })} <kbd className="ct-rg-key">→</kbd></button>
          </span>
        </>
      )}
    >
      <p className="ct-rg-ask">{t('cantoriumRegie.questions.which')}</p>
      <div className="ct-rg-answers">
        <Answer id="one" strong label={t('cantoriumRegie.questions.one')} keyName="1" disabled={pair === null || busy} onClick={() => answer('one')} />
        <Answer id="two" strong label={t('cantoriumRegie.questions.two')} keyName="2" disabled={pair === null || busy} onClick={() => answer('two')} />
        <Answer id="same" label={t('cantoriumRegie.questions.same')} keyName="0" disabled={pair === null || busy} onClick={() => answer('same')} />
        <Answer id="neither" label={t('cantoriumRegie.questions.neither')} keyName="N" disabled={pair === null || busy} onClick={() => answer('neither')} />
      </div>
    </Card>
  );
}
