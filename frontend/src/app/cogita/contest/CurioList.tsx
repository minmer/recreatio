/** 2026-12-07 — die Kuriositäten neben dem Podest (`contestCuriosities.ts`), in drei Gruppen; nichts, wenn nichts geschah. */

import { useMemo } from 'react';

import { useT } from '../../core/i18n';
import type { Card } from '../cardBasics';
import { checkCard } from '../cards';
import { curiosities, type CuriosityGroup } from './contestCuriosities';
import type { ContestState } from './contestModel';
import { rawRows, sessionStats } from './contestStats';

const check = (card: Card, given: unknown): number => checkCard(card, given).correctness;
const GROUPS: readonly CuriosityGroup[] = ['person', 'pair', 'game'];

export function Curiosities({ state, cardOf, me = null }: { state: ContestState; cardOf: (key: string | null, index: number) => Card | undefined; me?: string | null }) {
  const t = useT();
  const list = useMemo(() => {
    const rows = rawRows(state, check, cardOf);
    return curiosities(sessionStats(state, rows), rows);
  }, [state, cardOf]);
  if (list.length === 0) return null;
  const someone = t('contest.someone');
  return (
    <section className="ct-curios ct-panel" data-contest-curiosities={list.map((c) => c.id).join(',')}>
      <h2 className="ct-side-title">{t('contest.curio.title')}</h2>
      {GROUPS.map((g) => {
        const mine = list.filter((c) => c.group === g);
        if (mine.length === 0) return null;
        return (
          <div key={g} className="ct-curios-group">
            <h3>{t(`contest.curio.group.${g}`)}</h3>
            <ul>
              {mine.map((c) => (
                <li key={c.id} className={me !== null && c.people.includes(me) ? 'is-me' : undefined}>
                  {t(`contest.curio.${c.id}`, { ...c.vars, name: (c.vars.name as string) || someone, other: (c.vars.other as string) || someone })}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
