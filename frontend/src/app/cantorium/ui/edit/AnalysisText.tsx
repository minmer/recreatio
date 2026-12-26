/**
 * 2026-12-26 — WHERE A TAKE'S ANALYSIS IS, IN WORDS (documentation/CANTORIUM.md "Editor", decision 49): what is worked on now, how far,
 * for how long and with which neural model; or what a waiting take waits for. The time counts on every second, so a long stage is
 * seen to be alive. View.
 */

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useT } from '../../../core/i18n';
import { analysisQueue, subscribeQueue } from '../../analysis/client';

/** Minutes and seconds since `since` (`Date.now()`), counting. */
function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [since]);
  const s = Math.max(0, Math.round((now - since) / 1000));
  return <span className="ct-ed-clock">{`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}</span>;
}

export const useAnalysisQueue = () => useSyncExternalStore(subscribeQueue, analysisQueue, analysisQueue);

/** `short`: without "Analysing the take" (the take is named beside it). */
export function AnalysisText({ takeId, nameOf, short = false }: { takeId: string; nameOf: (takeId: string) => string; short?: boolean }) {
  const t = useT();
  const q = useAnalysisQueue();
  const now = q.running;
  if (now !== null && now.takeId === takeId) {
    return (
      <span data-analysis="running">
        {t(short ? 'cantoriumEdit.status.step' : 'cantoriumEdit.status.analysing', { stage: t(`cantoriumEdit.stage.${now.stage}`), pct: Math.round(now.fraction * 100) })}
        {now.model !== null && <> · {t('cantoriumEdit.status.model', { model: now.model })}</>}
        {' · '}<Elapsed since={now.startedAt} />
      </span>
    );
  }
  const place = q.waiting.indexOf(takeId);
  return (
    <span data-analysis="waiting">
      {place >= 0 && now !== null
        ? t('cantoriumEdit.status.queued', { count: place + 1, now: nameOf(now.takeId) })
        : t('cantoriumEdit.status.opening')}
    </span>
  );
}
