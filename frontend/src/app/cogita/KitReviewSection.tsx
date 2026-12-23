/**
 * 2026-12-22 — THE KITS OF THE WORKBENCH, TRIED IN THE IMPORT DIALOG (`kitReview.ts`): the trials of each kit, every tool of a
 * laboratory tried on its objects, the laboratories of the base judged again with a changed kit, and (V10) the samples of every
 * laboratory question that comes in, replayed through the grader. Run once per plan, after the dialog has drawn; nothing is saved by it.
 */

import { useEffect, useState } from 'react';

import { useT } from '../core/i18n';
import type { ImportPlan } from './json';
import { reviewKits, reviewWanted, type KitReview } from './kitReview';
import type { CogitaLibrary } from './store';

const done = new WeakMap<object, KitReview>();

export function KitReviewSection({ lib, plan }: { lib: CogitaLibrary; plan: ImportPlan }) {
  const t = useT();
  const [review, setReview] = useState<KitReview | null>(() => done.get(plan) ?? null);
  const [failed, setFailed] = useState('');
  const wanted = reviewWanted(plan);
  useEffect(() => {
    if (!wanted) return undefined;
    const had = done.get(plan);
    if (had !== undefined) { setReview(had); return undefined; }
    setReview(null);
    const timer = window.setTimeout(() => {
      try { const r = reviewKits(lib, plan); done.set(plan, r); setReview(r); } catch (e) { setFailed(e instanceof Error ? e.message : String(e)); }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [lib, plan, wanted]);
  if (!wanted) return null;
  if (failed !== '') return <p className="wk-error" data-kit-review="failed">{t('benchKits.dialog.failed', { why: failed })}</p>;
  if (review === null) return <p className="cg-muted" data-kit-review="busy">{t('benchKits.dialog.trying')}</p>;
  const { trials, tries, replays, samples } = review;
  if (trials.length === 0 && tries.length === 0 && replays.length === 0 && samples.length === 0) return null;
  const bad = trials.filter((x) => x.ok === false).length + tries.reduce((n, x) => n + x.tries.filter((y) => y.why !== '').length, 0) + replays.reduce((n, x) => n + x.labs.filter((y) => !y.ok).length, 0)
    + samples.reduce((n, x) => n + x.fails.length, 0);
  return (
    <section className="cg-review-part" aria-label={t('benchKits.dialog.title')} data-kit-review={bad}>
      <div className="cg-row"><strong>{t('benchKits.dialog.title')}</strong></div>
      <p className={bad > 0 ? 'wk-note' : 'cg-muted'}>{bad > 0 ? t('benchKits.dialog.someFailed', { count: bad }) : t('benchKits.dialog.allWell')}</p>
      {trials.length > 0 && (
        <details open={trials.some((x) => x.ok === false) || undefined}>
          <summary>{t('benchKits.dialog.trialsHead', { count: trials.length })}</summary>
          <ul className="cg-review-new">
            {trials.map((x, i) => (
              <li key={`${x.kit}:${x.name}:${x.sort}:${i}`} data-kit-trial={x.ok === null ? 'not' : x.ok ? 'ok' : 'fail'}>
                {x.ok === true ? t('benchKits.dialog.trialOk', { kit: x.kit, name: x.name || '—', sort: x.sort || '—' })
                  : x.ok === false ? t('benchKits.dialog.trialFail', { kit: x.kit, name: x.name || '—', sort: x.sort || '—', why: x.why })
                    : t('benchKits.dialog.trialNot', { kit: x.kit, name: x.name || '—', why: x.why })}
              </li>
            ))}
          </ul>
        </details>
      )}
      {tries.map((x) => (
        <details key={x.where} open={x.tries.some((y) => y.why !== '') || undefined}>
          <summary>{t('benchKits.dialog.triesHead', { where: x.where, count: x.tries.length })}</summary>
          <ul className="cg-review-new">
            {x.tries.map((y) => (
              <li key={y.tool} data-kit-try={y.idle === true ? 'idle' : y.why === '' ? 'ok' : 'fail'}>
                {y.why !== '' ? t('benchKits.dialog.tryFail', { label: y.label, why: y.why })
                  : y.idle === true ? (y.wait !== undefined ? t('benchKits.dialog.tryWait', { label: y.label, why: y.wait }) : t('benchKits.dialog.tryIdle', { label: y.label }))
                  : y.places === null ? t('benchKits.dialog.tryOkBench', { label: y.label })
                    : t('benchKits.dialog.tryOk', { label: y.label, places: y.places })}
              </li>
            ))}
          </ul>
        </details>
      ))}
      {replays.map((x) => (
        <details key={x.kit} open>
          <summary>{t('benchKits.dialog.replayHead', { kit: x.kit, count: x.labs.length })}</summary>
          <ul className="cg-review-new">
            {x.labs.map((y, i) => (
              <li key={`${y.lab}:${i}`} data-kit-replay={y.ok ? 'ok' : 'fail'}>
                {y.ok ? t('benchKits.dialog.replayOk', { lab: y.lab }) : t('benchKits.dialog.replayFail', { lab: y.lab, why: y.why || '—' })}
              </li>
            ))}
          </ul>
        </details>
      ))}
      {samples.map((x, i) => (
        <details key={`${x.lab}:${i}`} open={x.fails.length > 0 || undefined}>
          <summary>{t('benchKits.dialog.samplesHead', { lab: x.lab, count: x.count })}</summary>
          <ul className="cg-review-new">
            {x.fails.length === 0 && <li data-kit-sample="ok">{t('benchKits.dialog.samplesOk')}</li>}
            {x.fails.map((f, j) => <li key={`f${j}`} data-kit-sample="fail">{t('benchKits.dialog.sampleFail', { note: f })}</li>)}
            {x.advice.map((a, j) => <li key={`a${j}`} data-kit-sample="advice">{t('benchKits.dialog.sampleAdvice', { note: a })}</li>)}
          </ul>
        </details>
      ))}
    </section>
  );
}
