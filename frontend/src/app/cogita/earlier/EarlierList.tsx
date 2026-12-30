/**
 * ALL EARLIER WORLDS AND HOW FAR EACH ONE IS (Lexicon → earlier worlds): not in Orbis yet, in Orbis since when and where, or put aside. Who writes
 * in one takes it into Orbis from here, puts it aside, or puts it back. Nothing is deleted here.
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { fmtDate, useT } from '../../core/i18n';
import type { Ring } from '../../core/keys';
import { orbisRows, type OpenLibrary } from '../../library/library';
import { partPath, viewPath } from '../../routes';
import { Icon } from '../../ui/icons';
import { MenuButton } from '../../ui/Menu';
import { descendantsOf, type Descendant } from '../../orbis/transfer/memory';
import { wordsOf } from '../../orbis/ui/wordsOf';
import { earlierOf, isAway, setAside, type Earlier } from './earlierWorlds';

export type EarlierNow = ReadonlyMap<string, Earlier>;
export const earlierAt = (now: EarlierNow | null, id: string): Earlier | undefined => now?.get(id.toLowerCase());

/** What the collections are; `null` until it is known. `again` after a change. */
export function useEarlier(ring: Ring, bases: readonly OpenLibrary[] | null): { readonly now: EarlierNow | null; readonly again: () => void } {
  const [now, setNow] = useState<EarlierNow | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (bases === null) return undefined;
    let alive = true;
    void earlierOf(ring, bases).then((got) => { if (alive) setNow(new Map(got)); }, () => undefined);
    return () => { alive = false; };
  }, [ring, bases, tick]);
  return { now, again: useCallback(() => setTick((n) => n + 1), []) };
}

interface Props {
  readonly ring: Ring;
  readonly worlds: readonly OpenLibrary[];
  readonly now: EarlierNow | null;
  readonly onChanged: () => void;
  readonly iconOf: (id: string) => 'branch' | 'book';
  readonly subOf: (one: OpenLibrary) => ReactNode;
  readonly after: (one: OpenLibrary) => ReactNode;
}

export function EarlierList({ ring, worlds, now, onChanged, iconOf, subOf, after }: Props) {
  const t = useT();
  const [into, setInto] = useState<ReadonlyMap<string, readonly Descendant[]>>(new Map());
  const [failed, setFailed] = useState(false);
  const ids = worlds.map((w) => w.libraryId).join(' ');
  useEffect(() => {
    let alive = true;
    void (async () => {
      const rows = orbisRows(), out = new Map<string, readonly Descendant[]>();
      for (const id of ids.split(' ').filter((x) => x !== '')) out.set(id, await descendantsOf(ring, rows, id));
      if (alive) setInto(out);
    })().catch(() => undefined);
    return () => { alive = false; };
  }, [ring, ids]);
  const day = (iso: string): string => fmtDate(new Date(iso), { day: 'numeric', month: 'long', year: 'numeric' }, t.lang);
  const change = (one: OpenLibrary, on: boolean): void => { setFailed(false); void setAside(ring, one, on).then(onChanged, () => setFailed(true)); };
  const line = (one: OpenLibrary): ReactNode => {
    const aside = earlierAt(now, one.libraryId)?.aside ?? null, went = into.get(one.libraryId);
    const [first] = went ?? [], name = first === undefined ? '' : wordsOf(first.title, t.lang, first.language) || first.name;
    const state = went === undefined ? '' : first === undefined ? t('earlierWorlds.notYet') : t('earlierWorlds.since', { date: day(first.at), name });
    return (
      <div key={one.libraryId} className="cg-earlier" data-earlier={one.libraryId} data-earlier-state={aside !== null ? 'aside' : first === undefined ? 'open' : 'taken'}>
        <a className="wk-line is-wrap" href={viewPath('learn', one.libraryId)}>
          <span className="wk-line-ic"><Icon name={iconOf(one.libraryId)} /></span>
          <span className="wk-line-text">
            <span className="wk-line-title">{one.name}</span>
            <span className="wk-line-sub">{subOf(one)}</span>
            <span className="wk-line-sub">{aside !== null && <>{t('earlierWorlds.asideSince', { date: day(aside) })}{state !== '' && ' · '}</>}{state}</span>
          </span>
        </a>
        {(one.writes || first !== undefined) && (
          <MenuButton label={t('earlierWorlds.more', { name: one.name })} items={[
            ...(went ?? []).map((d) => ({ label: t('earlierWorlds.open', { name: wordsOf(d.title, t.lang, d.language) || d.name }), onSelect: () => { window.location.hash = partPath('orbis', d.library); } })),
            one.writes && { label: t(first === undefined ? 'earlierWorlds.take' : 'earlierWorlds.compare'), onSelect: () => { window.location.hash = partPath('orbis', 'transfer', one.libraryId); } },
            one.writes && { label: t(aside === null ? 'earlierWorlds.putAside' : 'earlierWorlds.putBack'), onSelect: () => change(one, aside === null) }
          ]} />
        )}
        {after(one)}
      </div>
    );
  };
  const shown = worlds.filter((w) => !isAway(earlierAt(now, w.libraryId))), away = worlds.filter((w) => !shown.includes(w));
  const taken = shown.filter((w) => (into.get(w.libraryId)?.length ?? 0) > 0).length;
  return (
    <>
      {shown.length > 0 && into.size > 0 && <p className="wk-box-empty" data-earlier-count="">{t('earlierWorlds.count', { taken, count: shown.length })}</p>}
      {shown.length === 0 && <p className="wk-box-empty">{t('earlierWorlds.empty')}</p>}
      {shown.map(line)}
      {away.length > 0 && (
        <details className="wk-fold cg-earlier-away" data-earlier-away="" open={shown.length === 0}>
          <summary>{t('earlierWorlds.away', { count: away.length })}</summary>
          <p className="wk-box-empty">{t('earlierWorlds.awaySays')}</p>
          {away.map(line)}
        </details>
      )}
      {failed && <p className="wk-error" role="alert">{t('earlierWorlds.failed')}</p>}
    </>
  );
}

/** On the page of the Lexicon: the way back to what was put aside, when the menu names it no more. */
export function EarlierAway({ ring, bases }: { readonly ring: Ring; readonly bases: readonly OpenLibrary[] | null }) {
  const t = useT();
  const { now } = useEarlier(ring, bases);
  const count = [...now?.values() ?? []].filter((one) => one.world && isAway(one)).length;
  return count === 0 ? null : <p data-earlier-link=""><a className="wk-link" href={viewPath('learn')}>{t('earlierWorlds.away', { count })}</a></p>;
}
