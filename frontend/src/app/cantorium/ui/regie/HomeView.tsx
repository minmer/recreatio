/**
 * 2026-12-26 — THE MAP AND THE NEXT STEP (documentation/CANTORIUM.md "Control room"): one tile per phrase with its words, in one of five
 * states (colour and icon), in sections that say whether there are enough good takes; above it the ONE next step and the minutes left,
 * the other ways smaller below it. A tap on a tile plays the phrase and opens it: keep it, give it back, mark it, sing it again,
 * the editor. What the Cantorium learned from the answers is said in words, with "forget this". Marks made on the phone show here on
 * the computer: they are in the review.
 */

import { useState } from 'react';
import { fmtNumber } from '../../../core/i18n';
import { useT } from '../../../core/i18n';
import { ask, toast } from '../../../ui/dialogs';
import { Icon, type IconName } from '../../../ui/icons';
import { WorkButton } from '../../../ui/WorkButton';
import { REGIE } from '../../dsp/regie/constants';
import { learnedWords } from '../../dsp/regie/prefs';
import type { Place, StepKind } from '../../dsp/regie/state';
import type { PhraseState } from '../../store/model';
import { sessionPath } from '../paths';
import { Answer, Card, PlayButton, useKeys } from './Card';
import { quoted, takeWords } from './regieWords';
import type { ScreenProps } from './RegieMode';
import { Waiting } from './Waiting';
import { FinishedLine } from '../session/FinishedLine';
import { LineButton, LineText } from './LineCard';

const ICONS: Readonly<Record<PhraseState, IconName>> = { good: 'check', mine: 'star', question: 'info', again: 'mic', missing: 'circle' };

export function HomeView(p: ScreenProps) {
  const { room, sound, view, canWrite, go, fail } = p;
  const t = useT();
  const [open, setOpen] = useState<number | null>(null);
  const place = open === null ? undefined : view.places[open];
  const { step } = view;

  const run = (kind: StepKind) => {
    if (kind === 'mix') window.location.hash = sessionPath(p.mode.studio.library.libraryId, p.mode.sessionId, 'mix');
    else if (kind === 'record') window.location.hash = sessionPath(p.mode.studio.library.libraryId, p.mode.sessionId, 'record');
    else if (kind !== 'build') go(kind);
  };
  const play = (one: Place) => {
    const id = `place:${one.index}`;
    if (sound.pressed(id)) return;
    sound.playVoice(id, view.segments, Math.max(0, one.from - 0.35), one.to + 0.35).catch(fail);
  };

  /* The other ways, smaller: everything that has something to do and is not the next step. */
  const ways: { kind: StepKind; count: number }[] = ([
    { kind: 'listen', count: 0 }, { kind: 'marks', count: view.marks.length }, { kind: 'questions', count: view.questions.length }, { kind: 'retakes', count: view.retakes.length },
    { kind: 'record', count: 0 }, { kind: 'mix', count: 0 }
  ] as const).filter((w) => w.kind !== step.kind && (w.count > 0 || ['listen', 'record', 'mix'].includes(w.kind)) && !(w.kind === 'listen' && view.segments.length === 0));

  return (
    <>
      <section className="wk-box ct-rg-step" data-ct="rg-step" data-step={step.kind}>
        <h2 className="ct-rg-step-q">{t('cantoriumRegie.whatNext')}</h2>
        {step.kind === 'build'
          ? canWrite
            ? <WorkButton className="wk-btn ct-rg-big" label={t('cantoriumRegie.next.build')} icon="layers" run={() => room.build()} onError={fail} attrs={{ 'data-ct': 'rg-next' }} />
            : <p className="wk-note">{t('cantoriumRegie.readOnly')}</p>
          : <button type="button" className="wk-btn ct-rg-big mo-press" onClick={() => run(step.kind)} data-ct="rg-next">{t(`cantoriumRegie.next.${step.kind}`, { count: step.count })}</button>}
        <p className="ct-rg-minutes" data-ct="rg-minutes">
          {step.kind === 'mix' ? t('cantoriumRegie.minutes.done') : step.kind === 'build' ? t('cantoriumRegie.nextNote.build') : view.minutes > 0 ? t('cantoriumRegie.minutes.left', { count: view.minutes }) : ''}
        </p>
        <div className="ct-rg-ways">
          {ways.map((w) => <button key={w.kind} type="button" className="wk-link-btn" onClick={() => run(w.kind)} data-ct={`rg-way-${w.kind}`}>{t(`cantoriumRegie.way.${w.kind}`, { count: w.count })}</button>)}
          {canWrite && step.kind !== 'build' && step.kind !== 'record' && (
            <button type="button" className="wk-link-btn" onClick={() => { void ask({ title: t('cantoriumRegie.rebuild.title'), body: t('cantoriumRegie.rebuild.body'), confirm: t('cantoriumRegie.rebuild.yes') }).then((yes) => { if (yes) room.build().then(() => toast(t('cantoriumRegie.rebuild.done'), { kind: 'ok' }), fail); }); }} data-ct="rg-rebuild">
              {t('cantoriumRegie.way.rebuild')}
            </button>
          )}
        </div>
      </section>

      <FinishedLine store={p.mode.studio.store} trackId={room.trackId} canWrite={canWrite} big />
      <Waiting {...p} />
      {view.misplaced.map((id) => <Misplaced key={id} {...p} take={id} />)}

      {place !== undefined && <PlaceCard {...p} place={place} onPlay={() => play(place)} onClose={() => { sound.stop(); setOpen(null); }} />}

      <div className="ct-rg-map" data-ct="rg-map-tiles">
        {view.sections.map((s, i) => {
          const first = s.places[0]!, last = s.places[s.places.length - 1]!;
          const enoughKey = s.weak > 0 && s.enough ? 'weak' : s.good > REGIE.enough[1] ? 'many' : s.enough ? 'yes' : 'no';
          return (
            <section key={first.index} className="ct-rg-section">
              <p className="ct-rg-section-h">
                <span>{t('cantoriumRegie.section.bars', { from: room.bar(first.from), to: room.bar(Math.max(last.from, last.to - 0.1)) })}</span>
                <span className="ct-quiet" data-ct="rg-enough" data-enough={enoughKey}>{t(`cantoriumRegie.section.${enoughKey}`, { count: s.good, min: REGIE.enough[0], max: REGIE.enough[1] })}</span>
              </p>
              <ul className="ct-rg-tiles" aria-label={t('cantoriumRegie.section.label', { n: i + 1 })}>
                {s.places.map((one) => (
                  <li key={one.index}>
                    <button
                      type="button" className={`ct-rg-tile mo-press is-${one.state}`} aria-pressed={open === one.index} data-ct="rg-tile" data-state={one.state} data-index={one.index}
                      onClick={() => { setOpen(one.index); play(one); }}
                      aria-label={t('cantoriumRegie.map.tile', { n: one.index + 1, bar: room.bar(one.from), words: quoted(t, room.words(one.index)), state: t(`cantoriumRegie.state.${one.state}`) })}
                    >
                      <span className="ct-rg-tile-top"><Icon name={ICONS[one.state]} /> {t('cantoriumRegie.place.line', { n: one.index + 1, bar: room.bar(one.from) })}</span>
                      <span className="ct-rg-tile-words">{quoted(t, room.words(one.index))}</span>
                      <span className="ct-rg-tile-state">{t(`cantoriumRegie.state.${one.state}`)}{one.take !== null && ` · ${takeWords(t, view, one.take)}`}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <Learned {...p} />
    </>
  );
}

function PlaceCard({ room, sound, view, canWrite, go, edit, fail, place, onPlay, onClose }: ScreenProps & { place: Place; onPlay: () => void; onClose: () => void }) {
  const t = useT();
  const kept = place.lock !== null || place.byHand;
  const choice = place.choice;
  const [open, setOpen] = useState(false);
  useKeys({ ' ': onPlay, escape: onClose });
  const whyKey = place.byHand ? 'byHand' : place.lock?.by === 'kept' ? 'kept' : place.lock !== null ? 'chosen' : place.state === 'again' ? 'weak'
    : choice === null || choice.rival === null ? 'only' : choice.confidence >= REGIE.sure ? 'sure' : 'unsure';
  const why = place.take === null ? null : t(`cantoriumRegie.why.${whyKey}`, { take: takeWords(t, view, place.take), other: takeWords(t, view, choice?.rival ?? null), points: fmtNumber(choice?.margin ?? 0, { maximumFractionDigits: 0 }, t.lang) });
  return (
    <Card
      key={place.index} id={`place-${place.index}`} where={<LineButton room={room} index={place.index} at={place.from} open={open} onOpen={() => setOpen((x) => !x)} />} words={quoted(t, room.words(place.index))} why={why}
      text={open ? <LineText room={room} view={view} index={place.index} focus={-1} canWrite={canWrite} fail={fail} /> : null}
      play={<PlayButton on={sound.what === `place:${place.index}`} label={t('cantoriumRegie.card.play')} onClick={onPlay} keyName={t('cantoriumRegie.key.space')} waits={sound.what === `place:${place.index}` ? sound.waits : null} />}
      details={edit === null || place.take === null ? null : () => edit(place.from)}
    >
      {canWrite && place.state !== 'missing' && (
        <div className="ct-rg-answers">
          <Answer id="wrong" icon="alert" label={t('cantoriumRegie.place.wrong')} onClick={() => { sound.stop(); room.markPlace(place.index).then(() => go('marks'), fail); }} />
          {kept && !place.byHand
            ? <Answer id="release" icon="undo" label={t('cantoriumRegie.place.release')} note={t('cantoriumRegie.place.releaseNote')} onClick={() => { room.release(place.index).catch(fail); }} />
            : <Answer id="keep" icon="star" label={t('cantoriumRegie.place.keep')} note={t('cantoriumRegie.place.keepNote')} disabled={place.lock !== null} onClick={() => { room.keep(place.index).catch(fail); }} />}
          <Answer id="again" icon="mic" label={t('cantoriumRegie.place.again')} disabled={Object.values(view.review.retakes).some((r) => r.state === 'open' && r.from < place.to - 0.01 && r.to > place.from + 0.01)} onClick={() => { room.askAgain(place.index).then(() => toast(t('cantoriumRegie.place.listed'), { kind: 'ok' }), fail); }} />
          <Answer id="close" icon="x" label={t('common.close')} onClick={onClose} />
        </div>
      )}
    </Card>
  );
}

/** A take that lies in the wrong place: said, not judged, and matched again when asked. */
function Misplaced({ room, view, canWrite, fail, take }: ScreenProps & { take: string }) {
  const t = useT();
  const [none, setNone] = useState(false);
  /* Which take, why, and what helps. */
  const m = view.facts.takes.find((x) => x.id === take)?.match;
  const whyKey = m !== undefined && m.unsure > m.far ? 'unsure' : 'far';
  return (
    <div className="wk-note ct-warn ct-rg-misplaced" role="status" data-ct="rg-misplaced">
      <p><Icon name="alert" /> {none
        ? t('cantoriumRegie.misplaced.none', { take: takeWords(t, view, take) })
        : <>{t(`cantoriumRegie.misplaced.${whyKey}`, { take: takeWords(t, view, take), count: whyKey === 'far' ? m?.far ?? 0 : m?.unsure ?? 0, of: m?.notes ?? 0 })} {t(`cantoriumRegie.misplaced.${whyKey}Help`)}</>}</p>
      {canWrite && !none && <WorkButton className="wk-btn wk-btn-quiet" label={t('cantoriumRegie.misplaced.match')} run={async () => { if (!(await room.matchAgain(take))) setNone(true); }} onError={fail} />}
    </div>
  );
}

function Learned({ room, view, canWrite, fail }: ScreenProps) {
  const t = useT();
  const said = learnedWords(view.pref);
  if (view.pref.answers === 0) return null;
  return (
    <details className="wk-box ct-rg-learned" data-ct="rg-learned">
      <summary>{t('cantoriumRegie.learned.title', { count: view.pref.answers })}</summary>
      {said.length === 0 ? <p>{t('cantoriumRegie.learned.nothing')}</p> : <ul>{said.map((x) => <li key={x.key}>{t(`cantoriumRegie.learned.${x.key}`)}</li>)}</ul>}
      <p className="ct-quiet">{t('cantoriumRegie.learned.note')}</p>
      {canWrite && <button type="button" className="wk-link-btn" onClick={() => { void ask({ title: t('cantoriumRegie.learned.forgetTitle'), body: t('cantoriumRegie.learned.forgetBody'), confirm: t('cantoriumRegie.learned.forget'), danger: true }).then((yes) => { if (yes) room.forget().catch(fail); }); }} data-ct="rg-forget">{t('cantoriumRegie.learned.forget')}</button>}
    </details>
  );
}
