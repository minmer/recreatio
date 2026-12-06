/**
 * WAS DIE KI SIEHT (2026-12-06) — eine Zeile über einem Werk (und überall, wo ein Behälter steht): „KI sieht den Stand von
 * 17:31", „seither geändert", „in älterer Form — wird neu gebaut", „noch nicht gebaut", und der Knopf „Jetzt für die KI
 * auffrischen". Die Abschrift baut dieser Browser (`aiAccess.ts`); hier steht nur, wie es um sie steht.
 */

import { useCallback, useEffect, useState } from 'react';

import { fmtDate, useT, type Lang } from '../core/i18n';
import type { LibraryStore } from '../library/libraryStore';
import { AI_BUILD_EVENT, aiBuildOf, loadAiAccess, type AiAccessList, type AiBuild } from './aiAccess';
import { snapshotState, type SnapshotState } from './snapshotFormat';

export type AiShown =
  | { readonly kind: 'noLink' }
  | { readonly kind: 'building' }
  | { readonly kind: 'failed'; readonly reason: string }
  | { readonly kind: SnapshotState; readonly madeAt: string | null };

/**
 * Wie es um die Abschrift EINES Behälters steht, über alle geltenden Links des Bereichs: die schlechteste zählt (eine
 * fehlende vor einer alten vor einer frischen) — die KI liest über jeden dieser Links. Ein laufender oder eben
 * gescheiterter Bau dieses Tabs geht vor.
 */
export function aiShownOf(list: AiAccessList | null, libraryId: string, build: AiBuild | undefined): AiShown {
  if (build?.state === 'building') return { kind: 'building' };
  const parts = (list?.accesses ?? []).filter((a) => a.ready && !a.expired && a.works).flatMap((a) => a.parts.filter((p) => p.libraryId === libraryId));
  if (parts.length === 0) return { kind: 'noLink' };
  const rank: Readonly<Record<SnapshotState, number>> = { missing: 0, oldFormat: 1, changed: 2, fresh: 3 };
  const worst = [...parts].sort((a, b) => rank[snapshotState(a)] - rank[snapshotState(b)])[0];
  const state = snapshotState(worst);
  if (build?.state === 'failed' && state !== 'fresh') return { kind: 'failed', reason: build.reason ?? '' };
  return { kind: state, madeAt: worst.madeAt };
}

/** „17:31" heute, sonst mit Tag. */
export function aiTime(madeAt: string | null, lang: Lang, now = new Date()): string {
  if (madeAt === null) return '';
  const d = new Date(madeAt);
  const today = d.toDateString() === now.toDateString();
  return fmtDate(d, today ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, lang);
}

export function AiSnapshotState({ store, writes }: { store: LibraryStore; writes: boolean }) {
  const t = useT();
  const [list, setList] = useState<AiAccessList | null>(null);
  const [build, setBuild] = useState<AiBuild | undefined>(aiBuildOf(store.libraryId));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const reload = useCallback(() => {
    void loadAiAccess(store.areaId).then(setList, () => setList(null));
  }, [store.areaId]);
  useEffect(() => {
    reload();
    const on = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== store.libraryId) return;
      setBuild(aiBuildOf(store.libraryId));
      reload();
    };
    window.addEventListener(AI_BUILD_EVENT, on);
    return () => window.removeEventListener(AI_BUILD_EVENT, on);
  }, [reload, store.libraryId]);

  const shown = aiShownOf(list, store.libraryId, build);
  if (list === null || shown.kind === 'noLink') return null;
  const refresh = async () => {
    setBusy(true);
    setNote(null);
    try {
      const done = await store.refreshAiNow(true);
      setNote(done !== null && done.failed > 0 ? t('aiAccess.state.failed', { reason: done.reason ?? '' }) : t('aiAccess.state.refreshed'));
    } finally {
      setBusy(false);
      reload();
    }
  };
  const words = shown.kind === 'building' ? t('aiAccess.state.building')
    : shown.kind === 'failed' ? t('aiAccess.state.failed', { reason: shown.reason })
    : t(`aiAccess.state.${shown.kind}`, { time: aiTime(shown.madeAt, t.lang) });
  return (
    <p className={`ai-state is-${shown.kind}`} title={t('aiAccess.state.hint')}>
      <span className="ai-state-words">{words}</span>
      {writes && (
        <button type="button" className="wk-link-btn" disabled={busy || shown.kind === 'building'} onClick={() => void refresh()}>
          {busy ? t('aiAccess.state.refreshing') : t('aiAccess.state.refresh')}
        </button>
      )}
      {note !== null && <span className="lib-meta">{note}</span>}
    </p>
  );
}
