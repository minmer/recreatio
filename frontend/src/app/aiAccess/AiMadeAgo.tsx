/**
 * WHEN THE LAST SNAPSHOT FOR AI WAS MADE (2026-12-26, the owner's wish) — "3 minutes ago (17:31)", counting on while it stands on
 * the screen: a day alone did not say whether an assistant reads the state of a minute or of three hours ago.
 *   `MadeAgo`     the words for one moment
 *   `AreaAiTime`  one line for an area: its newest snapshot, and how many collections changed since theirs was made
 */

import { useCallback, useEffect, useState } from 'react';

import { localeOf, useT, type Lang, type T } from '../core/i18n';
import { viewPath } from '../routes';
import { AI_BUILD_EVENT, loadAiAccess, type AiAccessList } from './aiAccess';
import { aiTime } from './AiSnapshotState';

const MINUTE = 60_000;

/** "3 minutes ago"; under a minute `null` (the caller says "just now"). A clock that runs ahead counts as now. */
export function agoWords(at: number, now: number, lang: Lang): string | null {
  const minutes = Math.floor((now - at) / MINUTE);
  if (minutes < 1) return null;
  const f = new Intl.RelativeTimeFormat(localeOf(lang), { numeric: 'always' });
  if (minutes < 60) return f.format(-minutes, 'minute');
  if (minutes < 48 * 60) return f.format(-Math.floor(minutes / 60), 'hour');
  return f.format(-Math.floor(minutes / 1440), 'day');
}

export function madeWords(madeAt: string, now: number, t: T): string {
  const ago = agoWords(new Date(madeAt).getTime(), now, t.lang);
  const time = aiTime(madeAt, t.lang, new Date(now));
  return ago === null ? t('aiAccess.time.now', { time }) : t('aiAccess.time.ago', { ago, time });
}

/** The time, read again often enough for minutes. */
export function useMinutes(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const again = () => { if (document.visibilityState !== 'hidden') setNow(Date.now()); };
    const timer = window.setInterval(again, 15_000);
    document.addEventListener('visibilitychange', again);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', again); };
  }, []);
  return now;
}

export function MadeAgo({ at }: { at: string }) {
  const t = useT();
  return <time dateTime={at}>{madeWords(at, Math.max(useMinutes(), Date.now()), t)}</time>;
}

/** Over the working links: the newest snapshot, and the collections with one that is no longer current. `null`: no link reads here. */
export function lastMade(list: AiAccessList): { readonly at: string | null; readonly changed: number } | null {
  const parts = list.accesses.filter((a) => a.works).flatMap((a) => a.parts);
  if (parts.length === 0) return null;
  const at = parts.map((p) => p.madeAt).filter((x): x is string => x !== null).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;
  return { at, changed: new Set(parts.filter((p) => !p.fresh).map((p) => p.libraryId)).size };
}

export function LastMade({ list }: { list: AiAccessList }) {
  const t = useT();
  const last = lastMade(list);
  if (last === null) return null;
  return (
    <span data-ai-last={last.at ?? ''}>
      <strong>{t('aiAccess.time.last')}</strong>{' '}
      {last.at === null ? t('aiAccess.time.none') : <MadeAgo at={last.at} />}
      {last.at !== null && last.changed > 0 && <> · {t('aiAccess.time.changed', { count: last.changed })}</>}
    </span>
  );
}

/** One line on the page of an area; without a link for AI it is not there. */
export function AreaAiTime({ areaId }: { areaId: string }) {
  const t = useT();
  const [list, setList] = useState<AiAccessList | null>(null);
  const reload = useCallback(() => { void loadAiAccess(areaId).then(setList, () => undefined); }, [areaId]);
  useEffect(() => {
    setList(null);
    reload();
    const seen = () => { if (document.visibilityState !== 'hidden') reload(); };
    /* Another browser may have made a newer one. */
    const timer = window.setInterval(seen, MINUTE);
    window.addEventListener(AI_BUILD_EVENT, reload);
    document.addEventListener('visibilitychange', seen);
    return () => { window.clearInterval(timer); window.removeEventListener(AI_BUILD_EVENT, reload); document.removeEventListener('visibilitychange', seen); };
  }, [reload]);
  if (list === null || lastMade(list) === null) return null;
  return (
    <p className="wk-ai-when" title={t('aiAccess.state.hint')}>
      <LastMade list={list} />{' '}
      <a href={viewPath('areas', areaId, 'dostep')}>{t('aiAccess.time.open')}</a>
    </p>
  );
}
