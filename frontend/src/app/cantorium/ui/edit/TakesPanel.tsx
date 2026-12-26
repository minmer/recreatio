/**
 * 2026-12-25 — TAKES AND COMPING (documentation/CANTORIUM.md "Editor", order §4): every take of the track scored per phrase
 * (`dsp/takes.ts` `scoreTake` in the analysis worker — intonation, timing, steadiness, noise, clipping, completeness), the best per
 * phrase marked; a cell chooses that take for that phrase, "Auto-comp" lets `autoComp` choose them all, the crossfade length is one
 * slider; the result is the track's comp (`store/sessions.ts` `updateTrack`). Under every phrase stands why this take plays it
 * (`compWhy.ts`), and the phrase can be heard in every take alone. The take lanes on the roll show the same comp; their borders
 * drag there. `useTakeScores` asks for the scores (the overview reads them too). View.
 */

import { Fragment, useEffect, useState } from 'react';
import { fmtDate, useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { WorkButton } from '../../../ui/WorkButton';
import type { LibraryStore } from '../../../library/libraryStore';
import { takeScores } from '../../analysis/client';
import { reasonText } from '../../dsp/suggest/words';
import type { Phrase, TakeScore } from '../../dsp/takes';
import type { Doc } from '../../store/docs';
import type { TakeDoc, TrackDoc } from '../../store/model';
import { ASPECTS, type PhraseWhy } from './compWhy';
import { valueText } from './words';

interface TakesProps {
  readonly track: Doc<TrackDoc>;
  readonly takes: readonly Doc<TakeDoc>[];
  /** Takes whose analysis is ready, in the order of the scores. */
  readonly ready: readonly string[];
  readonly scores: Scores | null;
  readonly failed: boolean;
  readonly why: readonly PhraseWhy[] | null;
  /** The words sung in a phrase ('' without a text). */
  readonly wordsOf: (phrase: Phrase) => string;
  /** Play a phrase of one take alone. */
  readonly onListen: (takeId: string, phrase: Phrase) => void;
  readonly edited: string | null;
  readonly editable: boolean;
  readonly onEdit: (takeId: string) => void;
  readonly onPick: (takeId: string, phrase: Phrase) => void;
  readonly onAuto: () => Promise<void>;
  readonly onFade: (ms: number) => void;
  readonly onOnly: (takeId: string) => void;
}

export interface Scores {
  readonly phrases: readonly Phrase[];
  /** One per ready take, in their order. */
  readonly takes: readonly TakeScore[];
}

/** The scores of a track's analysed takes; `version` names their analyses (a take analysed again is scored again). */
export function useTakeScores(store: LibraryStore, trackId: string | null, ready: readonly string[], version: string): { readonly scores: Scores | null; readonly failed: boolean } {
  const [got, setGot] = useState<{ readonly key: string; readonly scores: Scores | null } | null>(null);
  const key = `${trackId ?? ''}|${ready.join(',')}|${version}`;
  useEffect(() => {
    if (trackId === null || ready.length === 0) return undefined;
    let alive = true;
    takeScores(store, trackId, ready).then(
      (scores) => { if (alive) setGot({ key, scores }); },
      () => { if (alive) setGot({ key, scores: null }); }
    );
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, key]);
  const mine = got !== null && got.key === key ? got : null;
  return { scores: mine?.scores ?? null, failed: mine !== null && mine.scores === null };
}

/** Why this take plays this phrase, as sentences. */
function WhyText({ why, numberOf }: { why: PhraseWhy; numberOf: (id: string) => number }) {
  const t = useT();
  const n = why.take === null ? 0 : numberOf(why.take), m = why.rival === null ? 0 : numberOf(why.rival);
  const count = Math.round(Math.abs(why.margin));
  const names = (list: PhraseWhy['gains']) => list.map((a) => t(`cantoriumWords.take.aspect.${a}`)).join(', ');
  const rule = why.rule === 'whole' && why.margin < 0 ? 'wholeBehind' : why.rule;
  return (
    <>
      {t(`cantoriumEdit.why.${rule}`, { n, m, count })}
      {why.gains.length > 0 && <> {t('cantoriumEdit.why.gains', { aspects: names(why.gains) })}</>}
      {why.losses.length > 0 && <> {t('cantoriumEdit.why.losses', { m, aspects: names(why.losses) })}</>}
      {why.patches.length > 0 && <> {t('cantoriumEdit.why.patches', { takes: why.patches.map(numberOf).join(', ') })}</>}
    </>
  );
}

export function TakesPanel(p: TakesProps) {
  const t = useT();
  const readyIds = p.ready;
  const comp = p.track.doc.comp;
  const fade = comp?.segments[1]?.fadeMs ?? comp?.segments[0]?.fadeMs ?? 30;
  const [fadeNow, setFadeNow] = useState(fade);
  useEffect(() => setFadeNow(fade), [fade]);
  if (p.takes.length === 0) return <p className="wk-note ct-ed-empty">{t('cantoriumEdit.takes.none')}</p>;
  const sc = p.scores;
  const numberOf = (id: string) => p.takes.findIndex((x) => x.id === id) + 1;
  const cols = p.takes.filter((x) => readyIds.includes(x.id));
  const scoreOf = (takeId: string): TakeScore | undefined => sc?.takes[cols.findIndex((c) => c.id === takeId)];
  return (
    <div className="ct-ed-takes">
      <ul className="ct-ed-take-list">
        {p.takes.map((tk, i) => {
          const s = scoreOf(tk.id);
          const top = s?.reasons[0];
          return (
            <li key={tk.id} className={`ct-ed-take${tk.id === p.edited ? ' is-edited' : ''}`} data-take={tk.id}>
              <button type="button" className="ct-ed-take-name" aria-pressed={tk.id === p.edited} onClick={() => p.onEdit(tk.id)}>
                <strong>{t('cantoriumEdit.takes.take', { n: i + 1 })}</strong>
                <span className="ct-ed-take-when">{fmtDate(new Date(tk.doc.recordedAt), { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }, t.lang)}</span>
              </button>
              {s !== undefined && <span className="ct-ed-take-score">{t('cantoriumWords.take.score', { score: Math.round(s.score) })}</span>}
              {s === undefined && !readyIds.includes(tk.id) && <span className="ct-ed-take-score">{t('cantoriumEdit.takes.waiting')}</span>}
              {top !== undefined && <span className="ct-ed-take-why">{reasonText(top, t.lang, 'take.reason')}</span>}
              {s !== undefined && (
                <dl className="ct-ed-take-aspects">
                  {ASPECTS.map((a) => (
                    <div key={a}><dt>{t(`cantoriumWords.take.aspect.${a}`)}</dt><dd>{Math.round(s.aspects[a])}</dd></div>
                  ))}
                </dl>
              )}
              {p.editable && (
                <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => p.onOnly(tk.id)}>{t('cantoriumEdit.takes.only')}</button>
              )}
            </li>
          );
        })}
      </ul>
      {p.failed && <p className="wk-error">{t('cantoriumEdit.takes.failed')}</p>}
      {sc !== null && sc.phrases.length > 0 && cols.length > 0 && (
        <div className="ct-ed-comp">
          <p className="ct-ed-step-what">{t('cantoriumEdit.why.how')}</p>
          <table className="ct-ed-comp-table">
            <caption>{t('cantoriumEdit.takes.table')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('cantoriumEdit.takes.phrase')}</th>
                {cols.map((c) => <th key={c.id} scope="col">{t('cantoriumEdit.takes.take', { n: p.takes.findIndex((x) => x.id === c.id) + 1 })}</th>)}
              </tr>
            </thead>
            <tbody>
              {sc.phrases.map((ph, r) => {
                const vals = sc.takes.map((ts) => ts.phrases[r]?.score ?? 0);
                const best = vals.indexOf(Math.max(...vals));
                const why = p.why?.[r];
                const now = why?.take ?? null;
                const words = p.wordsOf(ph);
                return (
                  <Fragment key={r}>
                  <tr>
                    <th scope="row">{t('cantoriumEdit.takes.phraseN', { n: r + 1, from: valueText(t, 's', ph.from) })}</th>
                    {cols.map((c, k) => (
                      <td key={c.id}>
                        <button
                          type="button"
                          className={`ct-ed-cell${now === c.id ? ' is-chosen' : ''}${k === best ? ' is-best' : ''}`}
                          aria-pressed={now === c.id}
                          disabled={!p.editable}
                          onClick={() => p.onPick(c.id, ph)}
                        >
                          {Math.round(vals[k] ?? 0)}
                          {k === best && <Icon name="star" label={t('cantoriumEdit.takes.best')} />}
                        </button>
                      </td>
                    ))}
                  </tr>
                  <tr className="ct-ed-why" data-why={why?.rule ?? ''}>
                    <td colSpan={cols.length + 1}>
                      {words !== '' && <span className="ct-ed-why-words">{t('cantoriumEdit.why.words', { words })}</span>}
                      {why !== undefined && <span className="ct-ed-why-text"><WhyText why={why} numberOf={numberOf} /></span>}
                      <span className="ct-ed-why-play">
                        {cols.map((c) => (
                          <button key={c.id} type="button" className="wk-btn wk-btn-line wk-btn-small" data-listen={c.id} onClick={() => p.onListen(c.id, ph)}>
                            <Icon name="play" />{t('cantoriumEdit.takes.take', { n: numberOf(c.id) })}
                          </button>
                        ))}
                      </span>
                    </td>
                  </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          {p.editable && (
            <div className="ct-ed-comp-tools">
              <WorkButton label={t('cantoriumEdit.takes.auto')} icon="shuffle" run={p.onAuto} />
              {(comp?.segments.length ?? 0) > 1 && (
                <label className="ct-ed-fade">
                  <span>{t('cantoriumEdit.takes.fade')}</span>
                  <input
                    type="range" min={5} max={200} step={5} value={fadeNow}
                    aria-valuetext={valueText(t, 'ms', fadeNow)}
                    onChange={(e) => setFadeNow(Number(e.target.value))}
                    onPointerUp={() => p.onFade(fadeNow)}
                    onKeyUp={() => p.onFade(fadeNow)}
                  />
                  <output>{valueText(t, 'ms', fadeNow)}</output>
                </label>
              )}
            </div>
          )}
          {comp?.auto === true && <p className="wk-note">{t('cantoriumEdit.takes.autoNote')}</p>}
        </div>
      )}
    </div>
  );
}
