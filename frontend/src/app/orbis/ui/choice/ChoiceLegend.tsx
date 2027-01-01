/** ORBIS — THE SIGNS OF A CHOICE in the legend of the map. */

import { useMemo } from 'react';

import { hourOf, type MapLight } from '../../../cogita/worldmap/wmDaylight';
import { useT } from '../../../core/i18n';
import { coloursOf } from '../map/draw';
import { orbisPalette } from '../map/palette';
import { ChoiceSign } from './ChoiceSign';
import './choice.css';

export default function ChoiceLegend({ light }: { readonly light: MapLight }) {
  const t = useT();
  const colours = useMemo(() => coloursOf(orbisPalette(light, hourOf(new Date()))), [light]);
  return <>{(['part', 'waits', 'along', 'grown', 'grey'] as const).map((kind) => <li key={kind}><ChoiceSign kind={kind} colours={colours} />{t(`orbisChoice.legend.${kind}`)}</li>)}</>;
}
