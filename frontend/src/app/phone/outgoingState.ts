/**
 * WAS HINAUSGEHT UND WAS NICHT (2026-12-26) — der Stand für die Leiste über den Gesprächen, die Seite „Wysyłanie"
 * (`Outgoing.tsx`) und den Streifen im Formular: nicht gesendete, geplante, und die Wysyłki (viele SMS über eine Zeit
 * verteilt, `SmsBatches.java`). Alles liegt im Telefon; hier wird es nur gelesen.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { t } from '../core/i18n';
import { Phone, type BatchHold, type BatchItem, type BatchState, type BatchSummary, type NativeMessage, type ScheduledEntry } from './native';
import { UNSENT_AGE } from './unsent';

export const OUTGOING = 'wysylka';

export interface Tally {
  readonly total: number;
  /** Noch nicht hinaus (wartet oder eben übergeben). */
  readonly ahead: number;
  /** Vom Netz angenommen — die zugestellten eingeschlossen. */
  readonly sent: number;
  readonly delivered: number;
  /** Nicht gesendet oder nicht zustellbar. */
  readonly bad: number;
  readonly unsure: number;
  readonly manual: number;
  readonly cancelled: number;
}

export function tallyOf(b: Pick<BatchSummary, 'counts' | 'total'>): Tally {
  const n = (s: BatchState) => b.counts[s] ?? 0;
  return {
    total: b.total,
    ahead: n('waiting') + n('sending'),
    sent: n('sent') + n('delivered'),
    delivered: n('delivered'),
    bad: n('failed') + n('undelivered'),
    unsure: n('unsure'),
    manual: n('manual'),
    cancelled: n('cancelled')
  };
}

/** Der Stand in einer Zeile: „78 z 80 wysłanych · 61 doręczonych · 2 niewysłane" — jede Zahl nur, wenn es sie gibt. */
export function tallyText(x: Tally): string {
  return [
    t('phoneSend.tally.sent', { sent: x.sent, total: x.total }),
    x.delivered > 0 ? t('phoneSend.tally.delivered', { count: x.delivered }) : null,
    x.bad > 0 ? t('phoneSend.tally.bad', { count: x.bad }) : null,
    x.unsure > 0 ? t('phoneSend.tally.unsure', { count: x.unsure }) : null,
    x.manual > 0 ? t('phoneSend.tally.manual', { count: x.manual }) : null,
    x.cancelled > 0 ? t('phoneSend.tally.cancelled', { count: x.cancelled }) : null
  ].filter((one) => one !== null).join(' · ');
}

/** Lässt sich diese noch einmal senden — und ist es sicher, dass sie nicht ankam? (`unsure` nur einzeln, mit Frage.) */
export const failedItem = (i: BatchItem): boolean => i.state === 'failed' || i.state === 'undelivered';

/** Bei jeder Änderung einer Wysyłka (und wenn die App wieder vorn ist). */
export function onBatches(run: () => void): () => void {
  let handle: { remove: () => Promise<void> } | null = null;
  let alive = true;
  void Phone.addListener('batchChanged', () => { if (alive) run(); }).then((h) => {
    if (alive) handle = h; else void h.remove();
  }).catch(() => undefined);
  const back = () => { if (document.visibilityState === 'visible') run(); };
  document.addEventListener('visibilitychange', back);
  return () => {
    alive = false;
    void handle?.remove();
    document.removeEventListener('visibilitychange', back);
  };
}

/** Die Wysyłki dieses Telefons, neueste zuerst. */
export function useBatches(): { readonly batches: readonly BatchSummary[]; readonly hold: BatchHold | null } {
  const [now, setNow] = useState<{ batches: readonly BatchSummary[]; hold: BatchHold | null }>({ batches: [], hold: null });
  useEffect(() => {
    let alive = true;
    const load = () => { void Phone.batches().then((r) => { if (alive) setNow(r); }).catch(() => undefined); };
    load();
    const off = onBatches(load);
    return () => { alive = false; off(); };
  }, []);
  return now;
}

/** Nicht gesendete und geplante — neu gelesen mit `reload` (die Liste ruft es, wenn sich im Speicher etwas tut). */
export function useUnsentList(): { readonly unsent: readonly NativeMessage[] | null; readonly planned: readonly ScheduledEntry[]; readonly reload: () => void } {
  const [unsent, setUnsent] = useState<readonly NativeMessage[] | null>(null);
  const [planned, setPlanned] = useState<readonly ScheduledEntry[]>([]);
  const alive = useRef(true);
  const reload = useCallback(() => {
    void Phone.unsentList({ before: Date.now() - UNSENT_AGE }).then((r) => { if (alive.current) setUnsent(r.messages); })
      .catch(() => { if (alive.current) setUnsent((had) => had ?? []); });
    void Phone.scheduled().then(({ entries }) => {
      if (alive.current) setPlanned(entries.filter((e) => e.state !== 'sent').sort((a, b) => a.sendAt - b.sendAt));
    }).catch(() => undefined);
  }, []);
  useEffect(() => { alive.current = true; reload(); return () => { alive.current = false; }; }, [reload]);
  return { unsent, planned, reload };
}
