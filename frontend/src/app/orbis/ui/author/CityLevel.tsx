/** ORBIS — AT WHICH DEPTH OF THE REGIONS A REGION IS ONE CITY in the town view (`WorldEntry.cityLevel`). Only the picture. */

import { useState } from 'react';

import { useT } from '../../../core/i18n';
import type { Me } from '../../../core/me';
import type { RegionId } from '../../core/types';
import type { Stack } from '../../store/openStack';
import type { World } from '../../world/world';
import { levelOf, levelsOf, saidLevel } from '../town/cities';
import { headOf } from '../town/kept';
import { regionName } from './authorModel';
import { saveSetting, type Told } from './saveSetting';

/** Up to three regions that would be cities there: those at this depth first, then those that end above it. */
function examples(world: World, level: number): RegionId[] {
  const there: RegionId[] = [], above: RegionId[] = [];
  const walk = (id: RegionId, depth: number): void => {
    const r = world.regions.get(id);
    if (r === undefined) return;
    if (depth >= level) { if (r.towers.length > 0 || r.regions.length > 0) there.push(id); return; }
    if (r.towers.length > 0) above.push(id);
    for (const kid of r.regions) walk(kid, depth + 1);
  };
  for (const id of world.top) walk(id, 1);
  return [...there, ...above].slice(0, 3);
}

export function CityLevel({ stack, world, me, writes, reload }: { readonly stack: Stack; readonly world: World; readonly me: Me | null; readonly writes: boolean; readonly reload: () => void }) {
  const t = useT();
  const mine = stack.top.world.data.cityLevel;
  const facts = levelsOf(world);
  /* What holds without a word of this layer: the layers beneath, then the app. */
  const beneath = saidLevel({ ...world, layers: world.layers.slice(0, -1) });
  const said_ = mine ?? beneath;
  const shown = levelOf(world, said_, facts);
  const keeps = headOf(world)?.head.level;
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Told | null>(null);

  const save = async (cityLevel: number | null) => {
    if (me === null) return;
    setBusy(true);
    setSaid(null);
    setSaid(await saveSetting(stack, me.ring, { cityLevel }, reload, t));
    setBusy(false);
  };

  const choice = (value: number | null, label: string, under: string, off: boolean) => (
    <label key={value ?? 'app'} className="pe-check orb-choice">
      <input type="radio" name="orb-city-level" checked={(mine ?? null) === value} disabled={!writes || busy || off} onChange={() => void save(value)} data-aut-city-choice={value ?? ''} />
      <span>{label}{under !== '' && <><br /><small>{under}</small></>}</span>
    </label>
  );

  return (
    <details className="aut-more" data-aut-city={mine === undefined ? '' : 'mine'}>
      <summary>{t('orbisAuthor.city.title')}</summary>
      <p>{t('orbisAuthor.city.says')}</p>
      {mine === undefined && beneath !== null && <p>{t('orbisAuthor.city.holds', { said: beneath })}</p>}
      {said_ !== null && said_ <= facts.length && said_ !== shown && <p className="wk-note">{t('orbisAuthor.city.instead', { said: said_, level: shown })}</p>}
      {keeps !== undefined && keeps !== shown && <p className="wk-note">{t('orbisTown.places.level', { kept: keeps, level: shown })}</p>}
      <div className="wk-form orb-intervals">
        {choice(null, beneath === null ? t('orbisAuthor.city.app', { level: levelOf(world, null, facts) }) : t('orbisAuthor.city.beneath', { level: levelOf(world, beneath, facts) }), '', false)}
        {facts.map((f) => {
          const names = examples(world, f.level).map((id) => regionName(world, id, t.lang)).filter((n) => n !== '').join(', ');
          const under = [names === '' ? '' : t('orbisAuthor.city.example', { names }), f.fits ? '' : t('orbisAuthor.city.tooLarge')].filter((x) => x !== '').join(' · ');
          return choice(f.level, t('orbisAuthor.city.level', { level: f.level, cities: f.cities, usual: f.usual, largest: f.largest }), under, !f.fits);
        })}
      </div>
      <p><small>{t('orbisAuthor.city.only')}</small></p>
      {said !== null && <p className={said.wrong ? 'wk-error' : 'wk-note'} role={said.wrong ? 'alert' : 'status'} data-aut-city-said="">{said.text}</p>}
    </details>
  );
}
