/**
 * THE WHOLE DESCRIPTION OF A GROUP, for whoever is in it or writes it: what a person is asked, and where whole groups enter as well, what is
 * asked about the group and what its members are asked. Whoever enters reads only their own side (`sideOf`).
 */

import { ControllerClause } from '../../areas/ControllerClause';
import { useT } from '../../core/i18n';
import { sideOf, type Description } from './model';
import { LiveNow, Overview } from './Overview';

/** Nothing is asked about the members: both sides are told exactly that. */
export const asksMembers = (d: Pick<Description, 'members'>): boolean => (d.members ?? []).length > 0;

export function Sides({ description: d, heading = 2 }: { readonly description: Description; readonly heading?: 1 | 2 }) {
  const t = useT();
  if (d.who === 'persons') return <Overview description={d} heading={heading} />;
  const persons = d.who === 'both';
  return (
    <div className="ge" data-entry-sides={d.who}>
      {heading === 1 && <h1 className="wk-h1">{t('groupEntry.title')}</h1>}
      {persons && <Overview description={sideOf(d, 'person')} title={t('groupGoing.sides.person')} clause={false} />}
      <Overview description={sideOf(d, 'group')} title={t('groupGoing.sides.group')} clause={false} />
      <p className="ge-who" data-entry-with="">{t('groupGoing.sides.along')}</p>
      <Overview description={sideOf(d, 'member')} member title={t('groupGoing.sides.members')} nothing={t('groupGoing.sides.nothing')} clause={false} />
      {asksMembers(d) && <p className="ge-who">{t('groupGoing.sides.themselves')}</p>}
      <LiveNow places={d.places} />
      <ControllerClause controller={d.controller} context="collect" />
    </div>
  );
}
