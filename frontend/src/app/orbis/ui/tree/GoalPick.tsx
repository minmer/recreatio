/** ORBIS — choosing the goals: regions (all of them), towers by search; several at once. */

import { useState } from 'react';

import { useT } from '../../../core/i18n';
import type { RegionId } from '../../core/types';
import type { SavedGoal, Session } from '../../run/session';
import { useArrive, useNames } from '../learn/common';

const FOUND = 20;

export function GoalPick({ session, onDone, onCancel }: { readonly session: Session; readonly onDone: (goals: readonly SavedGoal[]) => void; readonly onCancel?: () => void }) {
  const t = useT();
  const names = useNames(session);
  const world = session.world;
  const [chosen, setChosen] = useState<readonly SavedGoal[]>(session.goals);
  const [search, setSearch] = useState('');
  const heading = useArrive<HTMLHeadingElement>('pick');
  const has = (kind: SavedGoal['kind'], id: string) => chosen.some((g) => g.kind === kind && g.id === id);
  const flip = (kind: SavedGoal['kind'], id: string) =>
    setChosen((c) => (has(kind, id) ? c.filter((g) => !(g.kind === kind && g.id === id)) : [...c, { kind, id }]));

  const words = search.trim().toLocaleLowerCase();
  const found: string[] = [];
  if (words.length >= 2) {
    for (const id of world.towers.keys()) {
      if (names.tower(id).toLocaleLowerCase().includes(words)) found.push(id);
      if (found.length >= FOUND) break;
    }
  }
  const towers = [...new Set([...chosen.filter((g) => g.kind === 'tower').map((g) => g.id), ...found])].filter((id) => world.towers.has(id));

  const row = (kind: SavedGoal['kind'], id: string, label: string) => (
    <label className="ort-pick">
      <input type="checkbox" checked={has(kind, id)} onChange={() => flip(kind, id)} data-ort-pick={`${kind}:${id}`} />
      <span>{label}{session.chosen?.rests({ kind, id }) === 'hidden' && <small data-ort-outside=""> {t('orbisTree.rest.mark')}</small>}</span>
    </label>
  );
  const regions = (ids: readonly RegionId[]) => (
    <ul>
      {ids.map((id) => (
        <li key={id}>
          {row('region', id, names.region(id))}
          {(world.regions.get(id)?.regions.length ?? 0) > 0 && regions(world.regions.get(id)!.regions)}
        </li>
      ))}
    </ul>
  );

  return (
    <section className="ort-picker" data-ort-picker="">
      <h2 ref={heading} tabIndex={-1} className="wk-h2">{t('orbisTree.pick.title')}</h2>
      <p className="orl-lede">{t('orbisTree.pick.says')}</p>
      {world.towers.size === 0 ? <p className="wk-note">{t(session.unread != null ? 'orbisMap.unread.text' : 'orbisMap.empty.text')}</p> : (
        <>
          <fieldset className="ort-fieldset">
            <legend className="wk-h3">{t('orbisTree.pick.regions')}</legend>
            {regions(world.top)}
          </fieldset>
          <fieldset className="ort-fieldset">
            <legend className="wk-h3">{t('orbisTree.pick.towers')}</legend>
            <input type="search" className="ort-search" value={search} onChange={(e) => setSearch(e.target.value)}
              aria-label={t('orbisTree.pick.search')} placeholder={t('orbisTree.pick.search')} data-ort-search="" />
            <ul>{towers.map((id) => <li key={id}>{row('tower', id, names.tower(id))}</li>)}</ul>
            {words.length >= 2 && found.length === 0 && <p className="orl-quiet">{t('orbisTree.pick.none')}</p>}
          </fieldset>
        </>
      )}
      <div className="orl-actions ort-sticky">
        <button type="button" className="wk-btn orl-main" disabled={chosen.length === 0 && session.goals.length === 0} onClick={() => onDone(chosen)} data-ort-save="">
          {chosen.length === 0 ? t('orbisTree.pick.choose') : t('orbisTree.pick.save', { count: chosen.length })}
        </button>
        {onCancel !== undefined && <button type="button" className="wk-btn wk-btn-line" onClick={onCancel}>{t('common.cancel')}</button>}
      </div>
    </section>
  );
}
