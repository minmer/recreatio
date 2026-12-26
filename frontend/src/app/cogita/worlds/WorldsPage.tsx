/**
 * 2026-12-26 — DIE SEITE „WELTEN" (`#/workspace/learn/<baza>/swiaty[/<gruppe>]`; documentation/COGITA-WORLDS.md, 4b): die Karte der Gruppe,
 * zu der diese Welt gehört, darunter dieselben Welten als Liste (Name, wie viele Türme man hat, wen sie braucht). Ein Tipp reist in eine Welt;
 * × dort führt hierher zurück, und die eigene Insel führt genau dorthin, wo man aus der Welt kam (`groupPaths.ts`).
 * Eine Welt, die dieser Mensch nicht lesen kann, kommt hier nicht vor: keine Insel, keine Lücke, keine Zahl (`useGroup.ts` fragt nur lesbare).
 */

import { useMemo } from 'react';

import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import type { Learner } from '../learn';
import { useCtx } from '../ui';
import { groupsIn, membersOf, needsBetween } from './groups';
import { layoutGroup } from './groupLayout';
import { hadIn } from './groupLand';
import { GroupMap, type GroupIsland } from './GroupMap';
import { goFrom, GROUP_WORD, worldHash } from './groupPaths';
import { useNears, usePictures } from './useGroup';
import './groupMap.css';

export function WorldsPage({ trail, learner }: { readonly trail: readonly string[]; readonly learner: Learner | null }) {
  const t = useT();
  const { lib, name, me, writes, href } = useCtx();
  const { nears, looked } = useNears(lib, name, me);
  const groups = useMemo(() => groupsIn(nears), [nears]);
  const mine = new Set((lib.settings().groups ?? []).map((g) => g.id));
  const asked = trail[0]?.toLowerCase();
  const group = groups.find((g) => g.id === asked) ?? groups.find((g) => mine.has(g.id)) ?? null;
  const members = useMemo(() => (group === null ? [] : membersOf(group.id, nears)), [group, nears]);
  const ids = members.map((w) => w.libraryId);
  const picture = usePictures(lib, learner, me, ids);
  const needs = useMemo(() => needsBetween(members), [members]);
  const at = typeof window === 'undefined' ? '' : window.location.hash;

  const worlds = useMemo(() => {
    const now = Date.now();
    const placed = layoutGroup(members.map((w) => ({ libraryId: w.libraryId, open: w.open, towers: w.map?.ids.length ?? 0 })), needs);
    return placed.map((p): GroupIsland => {
      const w = members.find((x) => x.libraryId === p.libraryId)!;
      const had = hadIn(w.map, picture(w.libraryId), now), all = w.map?.ids.length ?? 0;
      return {
        libraryId: w.libraryId, name: w.name, open: w.open, map: w.map, had, here: w.libraryId === lib.libraryId, href: worldHash(w.libraryId, at),
        says: w.map === null ? t('worldGroups.notYet') : had === null ? t('worldGroups.towers', { count: all })
          : all > 0 && had.size === all ? t('worldGroups.whole', { count: all }) : t('worldGroups.had', { done: had.size, all })
      };
    });
  }, [members, needs, picture, at, lib.libraryId, t]);

  if (group === null) {
    if (!looked) return <Loading />;
    return (
      <p className="wk-empty" data-group-none="">
        {t('worldGroups.none')}{' '}
        {writes && <a className="wk-link" href={href('ustawienia')}>{t('worldGroups.noneSettings')}</a>}
      </p>
    );
  }
  const known = worlds.filter((w) => w.had !== null);
  const done = known.reduce((s, w) => s + w.had!.size, 0), all = known.reduce((s, w) => s + w.map!.ids.length, 0);
  const nameOf = new Map(members.map((w) => [w.libraryId, w.name] as const));
  const tabs = groups.filter((g) => mine.has(g.id) || g.id === group.id);
  return (
    <div className="gm-page" data-group-page={group.id} data-group-looked={looked ? '1' : '0'}>
      <div className="gm-head">
        <h2 className="wk-h2">{group.name}</h2>
        {all > 0 && <p className="gm-sum" data-group-sum={`${done}/${all}`}>{t('worldGroups.sum', { done, count: all })}</p>}
      </div>
      {tabs.length > 1 && (
        <nav className="gm-groups" aria-label={t('worldGroups.others')}>
          {tabs.map((g) => <a key={g.id} className={`wk-btn${g.id === group.id ? '' : ' wk-btn-line'}`} href={href(GROUP_WORD, g.id)} aria-current={g.id === group.id ? 'page' : undefined}>{g.name}</a>)}
        </nav>
      )}
      <GroupMap key={group.id} name={group.name} worlds={worlds} needs={needs} />
      <section className="wk-box" aria-label={t('worldGroups.list')}>
        <ul className="gm-list">
          {worlds.map((w) => {
            const share = w.had === null || w.map === null || w.map.ids.length === 0 ? 0 : (100 * w.had.size) / w.map.ids.length;
            const asks = [...(needs.get(w.libraryId)?.keys() ?? [])].map((x) => nameOf.get(x)).filter((x): x is string => x !== undefined);
            const count = w.map?.ids.length ?? 0;
            return (
              <li key={w.libraryId}>
                <a className="wk-line is-wrap" href={w.href} onClick={(e) => goFrom(e, w.href)} data-group-row={w.libraryId}>
                  <svg className="gm-key" viewBox="0 0 34 34" aria-hidden="true">
                    <circle cx={17} cy={17} r={13} />
                    {share > 0 && <circle className="gm-share" cx={17} cy={17} r={13} pathLength={100} strokeDasharray={`${Math.max(3, share)} 100`} transform="rotate(-90 17 17)" />}
                  </svg>
                  <span className="wk-line-text">
                    <span className="wk-line-title">{w.name}</span>
                    <span className="wk-line-sub">
                      {w.map === null ? t('worldGroups.notYetLong') : w.had === null ? t('worldGroups.towersLong', { count }) : t('worldGroups.hadLong', { done: w.had.size, count })}
                      {asks.length > 0 && <> {t('worldGroups.needs', { names: asks.join(', ') })}</>}
                    </span>
                  </span>
                  <span className="wk-line-end">{w.here && t('worldGroups.here')}<Icon name="next" /></span>
                </a>
              </li>
            );
          })}
        </ul>
      </section>
      {looked && worlds.length < 2 && <p className="wk-note" data-group-alone="">{t('worldGroups.alone')}</p>}
    </div>
  );
}
