/**
 * 2026-12-25 — TAKES AND COMPING (documentation/CANTORIUM.md "Editor", order §4): every take of the track scored per phrase
 * (`dsp/takes.ts` `scoreTake` in the analysis worker — intonation, timing, steadiness, noise, clipping, completeness), the best per
 * phrase marked; a cell chooses that take for that phrase, "Auto-comp" lets `autoComp` choose them all, the crossfade length is one
 * slider; the result is the track's comp (`store/sessions.ts` `updateTrack`). The take lanes on the roll show the same comp; their
 * borders drag there. View.
 */

import { useEffect, useState } from 'react';
import { fmtDate, useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { WorkButton } from '../../../ui/WorkButton';
import type { LibraryStore } from '../../../library/libraryStore';
import { takeScores } from '../../analysis/client';
import { reasonText } from '../../dsp/suggest/words';
import type { Phrase, TakeScore } from '../../dsp/takes';
import type { Doc } from '../../store/docs';
import type { Comp, TakeDoc, TrackDoc } from '../../store/model';
import { valueText } from './words';

interface TakesProps {
  readonly store: LibraryStore;
  readonly track: Doc<TrackDoc>;
  readonly takes: readonly Doc<TakeDoc>[];
  /** Takes whose analysis is ready (scores wait for them). */
  readonly ready: readonly string[];
  readonly edited: string | null;
  readonly editable: boolean;
  readonly onEdit: (takeId: string) => void;
  readonly onPick: (takeId: string, phrase: Phrase) => void;
  readonly onAuto: (phrases: readonly Phrase[]) => Promise<void>;
  readonly onFade: (ms: number) => void;
  readonly onOnly: (takeId: string) => void;
}

const ASPECTS = ['pitch', 'timing', 'stability', 'noise', 'clipping', 'missing'] as const;

/** Which take the comp plays in the middle of a phrase. */
function chosen(comp: Comp | undefined, active: string | undefined, ph: Phrase): string | null {
  const mid = (ph.from + ph.to) / 2;
  const seg = comp?.segments.find((s) => s.from <= mid && s.to > mid);
  return seg?.take ?? ((comp?.segments.length ?? 0) > 0 ? null : (active ?? null));
}

export function TakesPanel(p: TakesProps) {
  const t = useT();
  const [scores, setScores] = useState<{ readonly key: string; readonly phrases: readonly Phrase[]; readonly takes: readonly TakeScore[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const readyIds = p.takes.map((x) => x.id).filter((id) => p.ready.includes(id));
  const key = readyIds.join(',');
  useEffect(() => {
    if (readyIds.length === 0) return undefined;
    let alive = true;
    setFailed(false);
    takeScores(p.store, p.track.id, readyIds).then(
      (r) => { if (alive) setScores({ key, ...r }); },
      () => { if (alive) setFailed(true); }
    );
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.store, p.track.id, key]);
  const comp = p.track.doc.comp;
  const fade = comp?.segments[1]?.fadeMs ?? comp?.segments[0]?.fadeMs ?? 30;
  const [fadeNow, setFadeNow] = useState(fade);
  useEffect(() => setFadeNow(fade), [fade]);
  if (p.takes.length === 0) return <p className="wk-note ct-ed-empty">{t('cantoriumEdit.takes.none')}</p>;
  const sc = scores !== null && scores.key === key ? scores : null;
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
      {failed && <p className="wk-error">{t('cantoriumEdit.takes.failed')}</p>}
      {sc !== null && sc.phrases.length > 0 && cols.length > 0 && (
        <div className="ct-ed-comp">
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
                const now = chosen(comp, p.track.doc.active, ph);
                return (
                  <tr key={r}>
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
                );
              })}
            </tbody>
          </table>
          {p.editable && (
            <div className="ct-ed-comp-tools">
              <WorkButton label={t('cantoriumEdit.takes.auto')} icon="shuffle" run={() => p.onAuto(sc.phrases)} />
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
