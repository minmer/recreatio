/**
 * 2026-12-07 (Eigentümer: „die Kuriositäten sollen so erscheinen wie ‚am schnellsten', ‚längste Serie' … eine Liste, durch die man
 * nach unten geht") — DIE EHRUNGEN AM ENDE: die Auszeichnungen und darunter die Kuriositäten (`contestCuriosities.ts`) als Karten
 * derselben Art (Symbol, Titel, Namen, Wert), in EINER Liste, die nach unten rollt. Kuriositäten nach Gruppen (Person, Paar, Spiel);
 * keine, wenn nichts geschah.
 */

import { useMemo, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import type { Card } from '../cardBasics';
import { checkCard } from '../cards';
import { Awards } from './ContestBoard';
import { curiosities, type CuriosityGroup } from './contestCuriosities';
import type { ContestState } from './contestModel';
import type { Standing } from './contestStandings';
import { awards } from './contestStandings';
import { rawRows, sessionStats } from './contestStats';

const check = (card: Card, given: unknown): number => checkCard(card, given).correctness;
const GROUPS: readonly CuriosityGroup[] = ['person', 'pair', 'game'];
const groupIcon = (g: CuriosityGroup): ReactNode => <Icon name={g === 'person' ? 'user' : g === 'pair' ? 'users' : 'flow'} />;

export function Honours({ rows, state, cardOf, me = null }: { rows: readonly Standing[]; state: ContestState; cardOf: (key: string | null, index: number) => Card | undefined; me?: string | null }) {
  const t = useT();
  const list = useMemo(() => {
    const raw = rawRows(state, check, cardOf);
    return curiosities(sessionStats(state, raw), raw);
  }, [state, cardOf]);
  const someone = t('contest.someone');
  const nameOf = (id: string) => state.entrants.get(id)?.name || rows.find((r) => r.participant === id)?.name || someone;
  return (
    <div className="ct-honours" data-contest-honours="">
      <Awards list={awards(rows)} me={me} />
      {GROUPS.map((g) => {
        const mine = list.filter((c) => c.group === g);
        if (mine.length === 0) return null;
        return (
          <section key={g} className="ct-curios" data-contest-curiosities={mine.map((c) => c.id).join(',')}>
            <h3 className="ct-curios-head">{t(`contest.curio.group.${g}`)}</h3>
            <ul className="ct-awards is-curios">
              {mine.map((c) => (
                <li key={c.id} className={`ct-award ct-panel${me !== null && c.people.includes(me) ? ' is-me' : ''}`}>
                  <span className="ct-award-icon">{groupIcon(g)}</span>
                  <span className="ct-award-title">{t(`contest.curio.short.${c.id}`)}</span>
                  {c.people.length > 0 && <strong className="ct-award-name">{c.people.map(nameOf).join(', ')}</strong>}
                  <span className="ct-award-value">{t(`contest.curio.${c.id}`, { ...c.vars, name: (c.vars.name as string) || someone, other: (c.vars.other as string) || someone })}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
